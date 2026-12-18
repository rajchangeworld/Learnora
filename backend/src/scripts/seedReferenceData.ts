import { Board } from '../modules/education/board.model.js';
import { Jurisdiction } from '../modules/education/jurisdiction.model.js';
import { Medium } from '../modules/education/medium.model.js';
import { JURISDICTIONS, MEDIUMS, NATIONAL_BOARDS } from './data/reference.js';

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export async function seedReferenceData() {
  await Promise.all([Jurisdiction.init(), Medium.init(), Board.init()]); // ensure indexes

  await Jurisdiction.bulkWrite(
    JURISDICTIONS.map((j) => ({
      updateOne: {
        filter: { code: j.code },
        update: { $set: { name: j.name, type: j.type, slug: slugify(j.name) } },
        upsert: true,
      },
    })),
  );

  await Medium.bulkWrite(
    MEDIUMS.map((m) => ({
      updateOne: { filter: { code: m.code }, update: { $set: m }, upsert: true },
    })),
  );

  const india = await Jurisdiction.findOne({ code: 'IN' }).lean();
  const mediums = await Medium.find({}).select('code').lean();
  const mediumId = new Map(mediums.map((m) => [m.code, m._id]));
  if (!india) throw new Error('National jurisdiction missing after upsert');

  await Board.bulkWrite(
    NATIONAL_BOARDS.map((b) => ({
      updateOne: {
        filter: { slug: b.slug },
        update: {
          $setOnInsert: {
            name: b.name,
            abbreviation: b.abbreviation,
            category: b.category,
            description: 'description' in b ? b.description : undefined,
            officialWebsite: b.officialWebsite,
            classes: [...b.classes],
            streams: [...b.streams],
            mediums: b.mediums.map((c) => mediumId.get(c)).filter(Boolean),
            jurisdiction: india._id,
            sortOrder: b.sortOrder,
            availability: 'coming_soon',
            verification: { status: 'pending' },
          },
        },
        upsert: true,
      },
    })),
  );

  return {
    jurisdictions: await Jurisdiction.countDocuments(),
    mediums: await Medium.countDocuments(),
    boards: await Board.countDocuments(),
  };
}
