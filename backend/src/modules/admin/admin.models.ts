import { Schema, model } from 'mongoose';

/** Snapshot of a content item after every change: full history + rollback source. */
const contentVersionSchema = new Schema(
  {
    entityType: { type: String, required: true },
    entityId: { type: Schema.Types.ObjectId, required: true },
    version: { type: Number, required: true },
    snapshot: { type: Schema.Types.Mixed, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true },
  },
  { timestamps: true },
);
contentVersionSchema.index({ entityType: 1, entityId: 1, version: -1 });
export const ContentVersion = model('ContentVersion', contentVersionSchema);

const adminActivitySchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, required: true },
    entityType: String,
    entityId: Schema.Types.ObjectId,
    meta: Schema.Types.Mixed,
    ip: String,
  },
  { timestamps: true },
);
adminActivitySchema.index({ createdAt: -1 });
adminActivitySchema.index({ actor: 1, createdAt: -1 });
export const AdminActivity = model('AdminActivity', adminActivitySchema);

/** Singleton document (key = "platform"). */
const platformSettingsSchema = new Schema(
  {
    key: { type: String, default: 'platform', unique: true },
    /** When false, everything marked premium is open to all students. */
    premiumEnabled: { type: Boolean, default: false },
    siteNotice: { type: String, maxlength: 300 },
    allowRegistrations: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const PlatformSettings = model('PlatformSettings', platformSettingsSchema);

export async function getSettings() {
  const s = await PlatformSettings.findOne({ key: 'platform' }).lean();
  return s ?? { key: 'platform', premiumEnabled: false, siteNotice: undefined, allowRegistrations: true };
}
