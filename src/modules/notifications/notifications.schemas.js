const { z } = require('zod');

const MAX_ENDPOINT_LENGTH = 2048;
const MAX_KEY_LENGTH = 255;
const MAX_USER_AGENT_LENGTH = 255;

const subscriptionSchema = z.object({
  endpoint: z.string().trim().min(1).max(MAX_ENDPOINT_LENGTH).url(),
  keys: z.object({
    p256dh: z.string().trim().min(1).max(MAX_KEY_LENGTH),
    auth: z.string().trim().min(1).max(MAX_KEY_LENGTH),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().trim().min(1).max(MAX_ENDPOINT_LENGTH),
});

module.exports = {
  subscriptionSchema,
  unsubscribeSchema,
  MAX_USER_AGENT_LENGTH,
};
