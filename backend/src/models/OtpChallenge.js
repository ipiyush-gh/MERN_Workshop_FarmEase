import mongoose from 'mongoose';

const otpChallengeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    userId: { type: String, required: true },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    resendAvailableAt: { type: Date, required: true },
    attemptsRemaining: { type: Number, required: true, default: 5 },
    status: {
      type: String,
      enum: ['active', 'consumed', 'invalidated', 'expired'],
      default: 'active',
    },
  },
  { timestamps: true, versionKey: false, collection: 'otp_challenges' }
);

otpChallengeSchema.index({ email: 1, status: 1 });
otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });

export const OtpChallengeModel =
  mongoose.models.OtpChallenge || mongoose.model('OtpChallenge', otpChallengeSchema);
