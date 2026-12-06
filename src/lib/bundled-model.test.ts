import { describe, expect, it } from 'vitest';
import { contentModelSchema } from './api-schemas';
import { loadBundledModel } from './api';
import { contentModel, model } from '../test/fixtures';
import bundledJson from '../../public/retailpulse-model.json';

describe('bundled last-known-valid content model (RP-R4)', () => {
  it('passes the same schema the fetched model must pass', () => {
    expect(contentModelSchema.safeParse(bundledJson).success).toBe(true);
  });

  it('builds the same public model the app builds from a fetched copy', () => {
    const bundled = loadBundledModel();

    expect(bundled.navigation).toEqual(model.navigation);
    expect(bundled.app.name).toBe(contentModel.data.app.name);
    expect(bundled.copy.errors).toEqual(model.copy.errors);
  });
});
