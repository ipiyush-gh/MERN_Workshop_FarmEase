import mongoose from 'mongoose';

const organizationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true, versionKey: false, collection: 'organizations' }
);

export const OrganizationModel =
  mongoose.models.Organization || mongoose.model('Organization', organizationSchema);
